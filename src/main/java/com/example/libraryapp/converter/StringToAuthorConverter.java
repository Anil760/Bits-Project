package com.example.libraryapp.converter;

import com.example.libraryapp.entity.Author;
import com.example.libraryapp.service.AuthorService;
import org.springframework.core.convert.converter.Converter;
import org.springframework.stereotype.Component;

/**
 * Converts String (author id) -> Author for Spring form binding (form:select with itemValue="id").
 */
@Component
public class StringToAuthorConverter implements Converter<String, Author> {

    private final AuthorService authorService;

    public StringToAuthorConverter(AuthorService authorService) {
        this.authorService = authorService;
    }

    @Override
    public Author convert(String source) {
        if (source == null || source.trim().isEmpty()) {
            return null;
        }
        try {
            Long id = Long.valueOf(source);
            return authorService.findById(id);
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
