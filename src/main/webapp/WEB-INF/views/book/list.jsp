<%@ page contentType="text/html;charset=UTF-8" %>
<%@ taglib prefix="c" uri="http://java.sun.com/jsp/jstl/core" %>
<%@ taglib prefix="t" tagdir="/WEB-INF/tags/" %>

<t:layout>
    <div class="d-flex justify-content-between align-items-center mb-4">
        <h2><i class="fas fa-book-open"></i> Books List</h2>
        <c:url value="/books/new" var="newBookUrl"/>
        <a href="${newBookUrl}" class="btn btn-success">
            <i class="fas fa-plus"></i> Add New Book
        </a>
    </div>

    <c:if test="${empty books}">
        <div class="alert alert-info text-center">
            No books found. <c:url value="/books/new" var="newBookUrl2"/><a href="${newBookUrl2}">Add the first one!</a>
        </div>
    </c:if>

    <c:if test="${not empty books}">
        <div class="table-responsive">
            <table class="table table-hover table-striped">
                <thead class="table-primary">
                <tr>
                    <th>ID</th>
                    <th>Title</th>
                    <th>ISBN</th>
                    <th>Genre</th>
                    <th>Authors</th>
                    <th width="150">Actions</th>
                </tr>
                </thead>
                <tbody>
                <c:forEach var="book" items="${books}">
                    <tr>
                        <td>${book.id}</td>
                        <td><strong>${book.title}</strong></td>
                        <td>${book.isbn}</td>
                        <td>${book.genre}</td>
                        <td>
                            <c:forEach var="author" items="${book.authors}" varStatus="status">
                                ${author.name}<c:if test="${!status.last}">,</c:if>
                            </c:forEach>
                        </td>
                        <td>
                            <c:url value="/books/edit/${book.id}" var="editUrl"/>
                            <c:url value="/books/delete/${book.id}" var="deleteUrl"/>
                            <a href="${editUrl}" class="btn btn-sm btn-warning">
                                <i class="fas fa-edit"></i>
                            </a>
                            <a href="${deleteUrl}" class="btn btn-sm btn-danger"
                               onclick="return confirm('Delete this book?')">
                                <i class="fas fa-trash"></i>
                            </a>
                        </td>
                    </tr>
                </c:forEach>
                </tbody>
            </table>
        </div>
    </c:if>
</t:layout>
